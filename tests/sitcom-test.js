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
  const settle = page => page.evaluate(() => document.querySelectorAll('.sc-frame img').forEach(i => i.loading = 'eager')).then(() => page.waitForFunction(() => [...document.querySelectorAll('.sc-frame img')].every(i => i.complete))).then(() => page.waitForTimeout(150));

  // data checks
  const data = await (await mk({ width: 800, height: 600 })).evaluate(() => {
    const D = window.SSSitcomData, L = window.SSBasicsData.lessons, bad = [];
    Object.entries(D.SCENES).forEach(([k, ep]) => { const [kind, id] = k.split(':');
      if (kind === 'lesson' && !L[id]) bad.push(k + ': no such lesson');
      if (ep.scenes.length < 1 || ep.scenes.length > 3) bad.push(k + ': 1 to 3 scenes');
      ep.scenes.forEach((s, i) => { if (!['now','short','steps','end'].includes(s.at)) bad.push(k + ' #' + (i+1) + ': bad at');
        (s.say || []).concat(s.after || []).forEach(l => { if (!D.WHO[l[0]]) bad.push(k + ' #' + (i+1) + ': unknown speaker ' + l[0]); });
        if (!s.learn) bad.push(k + ' #' + (i+1) + ': no takeaway');
        if (kind === 'lesson' && s.step && !L[id].steps[s.step-1]) bad.push(k + ' #' + (i+1) + ': no step ' + s.step); }); });
    return bad; });
  ok(!data.length, 'scene data is well formed' + (data.length ? ': ' + data.join('; ') : ''));
  for (const id of ['sitcom-insurance-1','sitcom-insurance-2','sitcom-insurance-3']) ok(fs.existsSync(path.join(ROOT, 'app/art/guides/' + id + '.webp')), id + '.webp is in the build');

  for (const [vp, tag] of [[{ width: 1280, height: 900 }, 'desktop'], [{ width: 390, height: 844 }, 'phone']]) {
    const page = await mk(vp);
    await view(page, 'owner', '#/lesson/insurance'); await settle(page);
    const n = await page.locator('.sc-still').count(); ok(n === 3, tag + ': owner sees 3 stills (' + n + ')');
    const loaded = await page.$$eval('.sc-frame img', a => a.filter(i => i.naturalWidth > 0).length); ok(loaded === 3, tag + ': all 3 pictures load');
    // order: still 1 before the 30-second card, still 2 between it and Do this, still 3 after Do this
    const order = await page.evaluate(() => { const kids = [...document.querySelector('.bas-lesson').children];
      const ix = sel => kids.findIndex(k => k.matches(sel) || k.querySelector(sel));
      const stills = kids.map((k, i) => k.classList.contains('sc-wrap') ? i : -1).filter(i => i >= 0);
      const short = ix('.bas-short'), steps = kids.findIndex(k => /Do this/.test((k.querySelector('h2') || {}).textContent || ''));
      return stills.length === 3 && stills[0] < short && short < stills[1] && stills[1] < steps && steps < stills[2]; });
    ok(order, tag + ': stills sit between the sections (why, 30-second, steps)');
    ok(await page.locator('.sc-twoshops').count() === 1, tag + ': Roscoe\'s two shops card shows');
    ok(await page.locator('.sc-laugh').count() === 3, tag + ': laugh-track sign on each still');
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
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
