// Run: node tests/sitcom-test.js [screenshot folder]
// The sitcom stills in a lesson (sitcom.js + sitcom-data.js), in the demo build served from disk:
// three stills between the sections of the Insurance lesson, pictures load, Roscoe's two-shops card, the
// hide/show switch, staff see only the cold open, every scene's data is well formed, and no page errors.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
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
    return page;
  };
  const view = (page, tier, hash) => page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash });
  const settle = page => page.evaluate(() => document.querySelectorAll('.sc-frame img').forEach(i => i.loading = 'eager')).then(() => page.evaluate(() => Promise.all([...document.querySelectorAll('.sc-frame img')].map(i => i.complete ? 0 : new Promise(r => { i.addEventListener('load', r, {once:true}); i.addEventListener('error', r, {once:true}); setTimeout(r, 10000); }))))).then(() => page.waitForTimeout(150));

  // data checks
  const data = await (await mk({ width: 800, height: 600 })).evaluate(() => {
    const D = window.SSSitcomData, L = window.SSBasicsData.lessons, bad = [];
    Object.entries(D.SCENES).forEach(([k, ep]) => { const [kind, id] = k.split(':');
      if (kind === 'lesson' && !L[id]) bad.push(k + ': no such lesson');
      if (ep.scenes.length < 1 || ep.scenes.length > 3) bad.push(k + ': 1 to 3 scenes');
      ep.scenes.forEach((s, i) => { if (!['now','short','steps','end'].includes(s.at)) bad.push(k + ' #' + (i+1) + ': bad at');
        (s.say || []).concat(s.after || []).forEach(l => { if (!D.WHO[l[0]]) bad.push(k + ' #' + (i+1) + ': unknown speaker ' + l[0]); });
        if (!s.learn) bad.push(k + ' #' + (i+1) + ': no takeaway');
        const say = s.say || []; if (say.length < 2 || say.length > 3) bad.push(k + ' #' + (i+1) + ': a gag is 2 or 3 balloons');
        say.forEach(l => { if (l[1].length > 80) bad.push(k + ' #' + (i+1) + ': balloon too long'); if (/(\.\.\.|…)$/.test(l[1])) bad.push(k + ' #' + (i+1) + ': balloon trails off'); });
        if (s.after && s.after.length) bad.push(k + ' #' + (i+1) + ': the gag must land in the picture (no lines under it)');
        if (kind === 'lesson' && s.step && !L[id].steps[s.step-1]) bad.push(k + ' #' + (i+1) + ': no step ' + s.step); });
      if (kind === 'lesson' && !ep.scenes.some(s => s.numbers && s.numbers.head && s.numbers.rows.length)) bad.push(k + ': needs the numbers (what doing it right saves)');
      if (!ep.ep || !ep.trope) bad.push(k + ': needs an episode title and a classic setup (trope)'); });
    // comic:false = a lesson taught by a diagram instead (PURPOSE RULE, Dec 6: a picture only where it shows the method)
    Object.keys(L).forEach(id => { if (!D.SCENES['lesson:' + id] && L[id].comic !== false) bad.push('lesson ' + id + ' has no episode'); });
    return bad; });
  ok(!data.length, 'scene data is well formed' + (data.length ? ': ' + data.join('; ') : ''));
  const P = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/art/guides/prompts.json'), 'utf8')), pid = new Set(P.images.map(i => i.id));
  const arts = await (await mk({ width: 800, height: 600 })).evaluate(() => ({ ids: Object.values(window.SSSitcomData.SCENES).flatMap(e => e.scenes.map(s => s.art)), ART: window.SSSitcomData.ART }));
  const noPrompt = arts.ids.filter(id => !pid.has(id)); ok(!noPrompt.length, 'every scene has an art prompt' + (noPrompt.length ? ': ' + noPrompt.join(', ') : ''));
  const noFile = arts.ART.filter(id => !fs.existsSync(path.join(ROOT, 'app/art/guides/' + id + '.webp'))); ok(!noFile.length, 'every listed picture is in the build' + (noFile.length ? ': ' + noFile.join(', ') : ''));
  for (const id of ['sitcom-insurance-1','sitcom-insurance-2','sitcom-insurance-3']) ok(fs.existsSync(path.join(ROOT, 'app/art/guides/' + id + '.webp')), id + '.webp is in the build');

  // Hand-over, handbook, first days and the why stories each show their own still (sitcom-ramp.js, Dec 4).
  { const page = await mk({ width: 1280, height: 900 });
    for (const [hash, art] of [['#/handover/start','sitcom-ramp-takeover'],['#/handover/calls','sitcom-ramp-know'],['#/handbook','sitcom-ramp-handbook'],['#/ramp','sitcom-ramp-mode'],['#/story/community','sitcom-story-community'],['#/story/regulars','sitcom-story-regulars']]) {
      await view(page, 'owner', hash); await page.waitForTimeout(300);
      const srcs = await page.evaluate(() => [...document.querySelectorAll('main .sc-frame img')].map(i => i.getAttribute('src')));
      ok(srcs.length === 1 && srcs[0].includes(art), hash + ' shows its still (' + art + ')' + (srcs.length === 1 ? '' : ': found ' + srcs.length)); }
    ok(!page.errs.length, 'hand-over and story stills: no page errors' + (page.errs.length ? ': ' + page.errs.join(' | ') : '')); }

  for (const [vp, tag] of [[{ width: 1280, height: 900 }, 'desktop'], [{ width: 390, height: 844 }, 'phone']]) {
    const page = await mk(vp);
    await view(page, 'owner', '#/lesson/insurance'); await settle(page);
    await page.evaluate(() => { const m = document.querySelector('.bas-more'); if (m) m.open = true; }); await page.waitForTimeout(200);
    const n = await page.locator('.sc-still').count(); ok(n === 3, tag + ': owner sees 3 stills (' + n + ')');
    const loaded = await page.$$eval('.sc-frame img', a => a.filter(i => i.naturalWidth > 0).length); ok(loaded === 3, tag + ': all 3 pictures load');
    // Gem first (Dec 6): the gem and Do this, then still 1; "Tell me more" holds the 30-second card, then stills 2 and 3
    const order = await page.evaluate(() => { const kids = [...document.querySelector('.bas-lesson').children];
      const gem = kids.findIndex(k => k.matches('.bas-gem')), first = kids.findIndex(k => k.classList.contains('sc-wrap')), moreIx = kids.findIndex(k => k.matches('.bas-more'));
      const more = kids[moreIx]; if (!more) return false; const mk = [...more.children];
      const short = mk.findIndex(k => k.matches('.bas-short')), rest = mk.map((k, i) => k.classList.contains('sc-wrap') ? i : -1).filter(i => i >= 0);
      return gem >= 0 && /Do this/.test(kids[gem].textContent) && gem < first && first < moreIx && rest.length === 2 && short < rest[0]; });
    ok(order, tag + ': gem and steps first, one still, the rest under Tell me more');
    ok(await page.locator('.sc-twoshops').count() === 1, tag + ': Roscoe\'s two shops card shows');
    ok(await page.locator('.sc-laugh').count() === 0, tag + ': no laugh-track sign');
    const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1); ok(wide, tag + ': no sideways scroll');
    await page.screenshot({ path: path.join(OUT, 'lesson-insurance-' + tag + '.png'), fullPage: true });
    for (let i = 0; i < 3; i++) await page.locator('.sc-still').nth(i).screenshot({ path: path.join(OUT, 'still-' + (i+1) + '-' + tag + '.png') });
    if (tag === 'desktop') { await page.locator('.sc-twoshops').screenshot({ path: path.join(OUT, 'roscoe-two-shops.png') });
      await page.locator('.sc-learn a').first().click(); await page.waitForTimeout(300);
      ok(await page.locator('.sc-flash').count() === 1, 'desktop: "Go to step" jumps to the step');
      await page.getByRole('button', { name: 'Hide comic scenes' }).click(); await page.waitForTimeout(200);
      ok(await page.locator('.sc-still').count() === 0, 'hide: scenes go away');
      await page.getByRole('button', { name: 'Show them' }).click(); await page.waitForTimeout(200);
      ok(await page.locator('.sc-still').count() === 3, 'show: scenes come back');
      await view(page, 'staff', '#/lesson/insurance'); await page.waitForTimeout(300);
      ok(await page.locator('.sc-still').count() === 1, 'staff: only the cold open (the rest of the lesson is for managers)'); }
    ok(!page.errs.length, tag + ': no page errors' + (page.errs.length ? ': ' + page.errs.join(' | ') : ''));
  }
  // each how-to guide page opens with its comic still (or its script card until the picture is drawn)
  { const page = await mk({ width: 390, height: 844 }); await view(page, 'owner', '#/guide/ein'); await page.waitForTimeout(500);
    ok(await page.locator('.sc-still').count() === 1, 'guide page: one comic still at the top');
    const n = await page.evaluate(() => Object.keys(window.SSSitcomData.SCENES).filter(k => k.startsWith('guide:')).length);
    const g = await page.evaluate(() => Object.keys(window.SSGuideData.guides).length);
    ok(n === g, 'every how-to guide has a scene (' + n + ' of ' + g + ')');
    ok(!page.errs.length, 'guide page: no page errors' + (page.errs.length ? ': ' + page.errs.join(' | ') : '')); }
  // every lesson scene has its picture (all 31 drawn and checked, Dec 4 2026); guide stills are drawn in batches
  { const page = await mk({ width: 390, height: 844 }); const miss = await page.evaluate(() => { const D = window.SSSitcomData;
      return Object.entries(D.SCENES).filter(([k]) => k.startsWith('lesson:')).flatMap(([, e]) => e.scenes).filter(s => !D.art(s.art) && !(D.PENDING || []).includes(s.art)).map(s => s.art); });
    ok(!miss.length, 'every scene has its picture' + (miss.length ? ': missing ' + miss.join(', ') : '')); }
  // a lesson whose pictures aren't drawn yet shows script cards, with the episode's classic setup on the slate
  { const page = await mk({ width: 390, height: 844 }); const pick = await page.evaluate(() => { const D = window.SSSitcomData;
      return Object.keys(D.SCENES).filter(k => k.startsWith('lesson:')).map(k => k.split(':')[1]).find(id => D.SCENES['lesson:' + id].scenes.every(s => !D.art(s.art))); });
    if (pick) { await view(page, 'owner', '#/lesson/' + pick); await page.waitForTimeout(400);
      ok(await page.locator('.sc-soon').count() >= 1, 'no-art lesson (' + pick + '): shows script cards');
      ok(/A classic:/.test(await page.locator('.sc-trope').first().textContent()), 'no-art lesson: classic setup on the slate');
      ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no-art lesson: no sideways scroll');
      await page.screenshot({ path: path.join(OUT, 'lesson-' + pick + '-script-phone.png'), fullPage: true }); }
    ok(!page.errs.length, 'script cards: no page errors' + (page.errs.length ? ': ' + page.errs.join(' | ') : '')); }
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
