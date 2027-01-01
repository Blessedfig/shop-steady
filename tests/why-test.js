// Run: node tests/why-test.js [screenshot folder]
// The why behind every task, in the demo build served from disk:
//   A. staff read a course: every step says why it helps them; the research behind it is one tap away
//   B. the owner adds their own reasons, one step at a time (type, or "That's my reason too"), and staff then see them
//   C. editing a course keeps the whys
//   D. "Owners who lived it": textbook vs owners vs research, filters, sources, links from lessons
//   E. June knows the whys and the stories
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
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
    page.errs = []; page.on('pageerror', e => page.errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) page.errs.push(m.text()); });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    return page;
  };
  const shot = (page, n) => page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  const txt = page => page.locator('main').innerText();
  const view = async (page, tier, hash) => { await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(250); };

  for (const [vp, tag] of [[{ width: 390, height: 844 }, 'phone'], [{ width: 1280, height: 900 }, 'desktop']]) {
    const page = await mk(vp);
    // A. staff
    await view(page, 'staff', '#/course/frontdesk');
    let t = await txt(page);
    ok((t.match(/Why this helps you:/g) || []).length === 8, tag + ': staff see "Why this helps you" on all 8 front desk steps (p11: special orders, gift cards, returns)');
    ok(!/Why it helps the store/.test(t), tag + ': staff are not shown the store-side line');
    ok(/Owners who lived this/.test(t) && /beat Amazon/.test(t), tag + ': the research behind the course is linked');
    if (tag === 'phone') await shot(page, '1-staff-course-phone');

    // B. owner adds reasons
    await view(page, 'owner', '#/training');
    t = await txt(page);
    const m0 = t.match(/Tell your team why\s*(\d+) of (\d+)/); ok(m0 && m0[1] === '0' && +m0[2] >= 26, tag + ': owner sees "Tell your team why 0 of ' + (m0 && m0[2]) + '"');
    if (tag === 'phone') await shot(page, '2-owner-training-phone');
    await page.locator('a[href="#/reasons"]').first().click(); await page.waitForTimeout(250);
    t = await txt(page);
    ok(/Why do you do it this way\?/.test(t) && /Greet everyone/.test(t), tag + ': first question is the first step, one at a time');
    ok((await page.locator('main textarea').count()) === 1, tag + ': exactly one question on screen');
    await page.locator('main textarea').fill('Antigo is small. People remember whether they were noticed, and they tell their friends.');
    if (tag === 'phone') await shot(page, '3-owner-reason-phone');
    await page.getByRole('button', { name: 'Save and next' }).click(); await page.waitForTimeout(250);
    t = await txt(page);
    ok(/1 of \d+ steps explained/.test(t) && /Customer pickup/.test(t), tag + ': saved, moved to the next step');
    await page.getByRole('button', { name: "That's my reason too" }).click(); await page.waitForTimeout(250);
    ok(/2 of \d+ steps explained/.test(await txt(page)), tag + ': one tap to agree with the built-in reason');
    await page.getByRole('button', { name: 'Skip for now' }).click(); await page.waitForTimeout(250);
    ok(/We're out of|We’re out of/.test(await txt(page)), tag + ': skip goes to the next unanswered step');
    await view(page, 'manager', '#/course/frontdesk');
    t = await txt(page);
    ok(/Why we do it this way[^:]*: Antigo is small/.test(t), tag + ': the team sees the owner\'s reason under the step');
    ok(/Why it helps the store:/.test(t), tag + ': managers also see why it helps the store');
    if (tag === 'desktop') await shot(page, '4-manager-course-desktop');

    // C. edit keeps whys
    await view(page, 'owner', '#/courseedit/pos');
    await page.locator('main form button[type=submit]').click(); await page.waitForTimeout(300);
    t = await txt(page);
    ok((t.match(/Why this helps you:/g) || []).length === 3, tag + ': saving an edited course keeps every why');

    // D. stories
    await view(page, 'staff', '#/stories');
    t = await txt(page);
    ok(/All 7/.test(t) && /Clash 4/.test(t), tag + ': 7 sample stories, 4 clashes');
    if (tag === 'phone') await shot(page, '5-stories-list-phone');
    await page.getByRole('button', { name: /^Clash/ }).click(); await page.waitForTimeout(200);
    ok((await page.locator('main .list .item').count()) === 4, tag + ': Clash filter shows the 4 clashes');
    await view(page, 'staff', '#/story/goodjobs');
    t = await txt(page);
    ok(/The textbook says/.test(t) && /What owners found/.test(t) && /What the research shows/.test(t) && /Mud Bay/.test(t), tag + ': a story shows textbook, owners, research and the real story');
    ok((await page.locator('main a[href^="https://"]').count()) >= 2, tag + ': sources are linked');
    ok(/What we couldn't confirm/.test(t), tag + ': says what could not be confirmed');
    await shot(page, '6-story-goodjobs-' + tag);
    await view(page, 'owner', '#/lesson/cash');
    await page.evaluate(() => document.querySelectorAll('main details.bas-more').forEach(d => d.open = true));
    ok(/Owners who lived this/.test(await txt(page)) && /How much cash/.test(await txt(page)), tag + ': lessons link to their stories');

    // E. June
    const j = await page.evaluate(async () => { const a = await SSJune.answer('why do we greet everyone'); const b2 = await SSJune.answer('should I grow or stay small'); return [(a.list || []).map(x => x.t + ' ' + x.body), (b2.list || []).map(x => x.t)]; });
    ok(j[0].some(x => /Greet everyone/.test(x) && /Why it helps you/.test(x)), tag + ': June answers with the why');
    ok(j[1].some(x => /always try to grow/.test(x)), tag + ': June finds the owner story');
    // F. every screen: the "?" says why, with a deeper layer and sources
    const miss = await page.evaluate(() => { const A = SSApp; A.state().tier = 'owner'; return Object.keys(A.VIEWS).filter(k => !A.VIEWS[k].hidden && k !== 'home' && A.viewOn(k) && !SSWhy.screens[k]); });
    ok(!miss.length, tag + ': every visible screen has a why line' + (miss.length ? ' (missing: ' + miss.join(', ') + ')' : ''));
    const badTheme = await page.evaluate(() => Object.entries(SSWhy.screens).filter(([, x]) => x[1] && !SSWhy.themes[x[1]]).map(([k]) => k));
    ok(!badTheme.length, tag + ': every theme a screen points to exists ' + badTheme.join(','));
    const noSrc = await page.evaluate(() => Object.values(SSWhy.themes).filter(t => !t.ev.length || t.ev.some(e => !/^https:\/\//.test(e[2]))).map(t => t.id));
    ok(!noSrc.length, tag + ': every theme has findings with https sources ' + noSrc.join(','));
    await view(page, 'manager', '#/count');
    await page.locator('main .helpq').first().click(); await page.waitForTimeout(200);
    t = await txt(page);
    ok(/Why it matters: A shelf count/.test(t), tag + ': "?" on Stock count opens with why it matters');
    await page.locator('main .whyblock details summary').first().click(); await page.waitForTimeout(200);
    t = await txt(page);
    ok(/65% were inaccurate/.test(t) && (await page.locator('main .whyblock a[href^="https://"]').count()) >= 2, tag + ': Go deeper shows the research with links');
    await shot(page, '7-count-why-' + tag);
    await view(page, 'owner', '#/reasons/' + encodeURIComponent('screen|count'));
    t = await txt(page);
    ok(/Screens in the app/.test(t) && /Stock count/.test(t), tag + ': owner can give a reason for a screen too');
    await page.locator('main textarea').fill('We count manga every month because it sells fastest and walks most.');
    await page.getByRole('button', { name: 'Save and next' }).click(); await page.waitForTimeout(200);
    await view(page, 'manager', '#/count');
    await page.locator('main .helpq').first().click(); await page.waitForTimeout(200);
    ok(/Why we do it this way[^:]*: We count manga/.test(await txt(page)), tag + ': the owner\'s screen reason shows on its "?"');
    await view(page, 'staff', '#/why');
    t = await txt(page);
    ok((await page.locator('main details.whydeep').count()) === await page.evaluate(() => Object.keys(SSWhy.themes).length), tag + ': the reasons library lists every theme');
    if (tag === 'phone') { await page.locator('main details.whydeep summary').nth(5).click(); await page.waitForTimeout(150); await shot(page, '8-why-library-phone'); }
    await view(page, 'staff', '#/course/openclose');
    ok(/The research behind this course/.test(await txt(page)), tag + ': courses link to their research');
    ok(!page.errs.length, tag + ': no page errors ' + page.errs.join(' | '));
  }
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
