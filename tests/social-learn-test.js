// Run: node tests/social-learn-test.js [screenshot folder]
// "Getting the word out" lessons (social-learn-data.js) and the post mistake checker (social.js), Dec 6 2026.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  const view = async (tier, hash) => { await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(350); };
  const txt = () => page.locator('main').innerText();

  const d = await page.evaluate(() => { const B = window.SSBasicsData, E = window.SSEvidence, LD = window.SSLearnData;
    const ids = ['postright','socialmistakes','sellsocial','whichplatforms'];
    return { have: ids.filter(i => B.lessons[i] && B.lessons[i].ch === 'social'), chapter: B.chapters.some(c => c[0] === 'social'),
      post: B.learnAt.post, social: B.learnAt.social, extras: ids.filter(i => LD['lesson:'+i] && LD['lesson:'+i].exec && LD['lesson:'+i].simple),
      levels: ids.map(i => E.backing('lesson:'+i, {ev:B.lessons[i].ev, ch:'social'})).map(x => x.level + (x.unchecked.length ? '!' : '')) }; });
  ok(d.have.length === 4 && d.chapter, 'four social lessons in the "Getting the word out" chapter');
  ok(d.post[0] === 'postright' && d.social[0] === 'socialmistakes', 'lessons sit on Make a post and Social posts');
  ok(d.extras.length === 4, 'every lesson has quick tips and simple steps');
  ok(d.levels.every(l => !/!|none/.test(l)), 'every source is a graded record and each lesson is backed: ' + d.levels.join(' '));

  const c = await page.evaluate(() => { const k = (t, p) => window.SSApp.socialCheck(t, p).map(x => x[0]).join(',');
    return { link: k('New manga! https://shop.example.com/x Message us to hold one', 'x'), bait: k('Like and share to win! Stop in Saturday.', 'x'),
      tag: k('Tag a friend who needs this. Come in today.', 'x'), clean: k('Just in: the new Frieren volume. On the front table now, message us to hold one.', 'x'),
      nophoto: k('On the front table now.', null), tags: k('Come in! #a #b #c #d #e #f', 'x'), shout: k('BIGGEST SALE OF THE YEAR EVERYTHING MUST GO', 'x'), next: k('A lovely new book arrived today for everyone.', 'x').includes('next') ? 'next' : 'none' }; });
  ok(c.link === 'link', 'flags a web link: ' + c.link);
  ok(c.bait === 'bait' && c.tag === 'bait', 'flags "like and share to win" and "tag a friend": ' + c.bait + ' / ' + c.tag);
  ok(c.clean === '', 'a good post gets no flags: "' + c.clean + '"');
  ok(c.nophoto === 'photo' && c.tags.includes('tags') && c.shout.includes('shout'), 'flags no photo, hashtag walls and shouting');

  await view('staff', '#/post'); let t = await txt();
  ok(/Learn this/.test(t) && /(Your own photo, two lines|A post people stop for)/.test(t), 'Make a post shows the Learn this strip (New: full strip, Expert: one line)');
  await page.fill('main textarea[name=caption]', 'Like and share to win! https://example.com');
  await page.waitForTimeout(150); t = await txt();
  ok(/There is a web link/.test(t) && /like, share, tag/.test(t) && /you can still send it/.test(t), 'live warnings while typing, marked as tips');
  await page.locator('.postcheck').screenshot({ path: path.join(OUT, 'post-check.png') });
  const btn = page.locator('main form button[type=submit]');
  ok(await btn.isEnabled(), 'warnings never disable sending');
  await page.fill('main textarea[name=caption]', 'Just in: the new Frieren volume. On the front table now, message us to hold one.');
  await page.waitForTimeout(150); t = await txt();
  ok(!/There is a web link/.test(t) && /No photo yet/.test(t), 'warnings clear when fixed (photo still missing)');

  await view('owner', '#/lesson/socialmistakes'); await page.evaluate(() => document.querySelectorAll('main details').forEach(d => d.open = true)); t = await txt();
  ok(/Social mistakes owners make/.test(t) && /What the research says/.test(t) && /Myths to ignore/.test(t), 'mistakes lesson with research box and myths');
  await page.screenshot({ path: path.join(OUT, 'lesson-socialmistakes.png'), fullPage: false });
  await view('owner', '#/social'); t = await txt();
  ok(/Learn this/.test(t), 'Social posts shows Learn this');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
