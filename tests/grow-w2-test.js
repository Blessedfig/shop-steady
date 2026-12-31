// Run: node tests/grow-w2-test.js [screenshot folder]
// Wave 2 (Dec 24 playtest zv268, zv265, zv269; council r120 items 18, 19), in the demo app:
//   1. Grow/social: no developer words for the owner (docs file names, OBS, stream key); "Save the photo" only on a
//      post with a photo; a post in Ready to go out has Edit and Delete (Delete asks first)
//   2. A switched-off module (Store rewards) says what it does; the owner turns it on right there; others are told to
//      ask the owner
//   3. Today tells managers and the owner about a worked day with no drawer count, linking to Drawer counts; quiet
//      otherwise (demo sample days, owner-only days, staff)
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  // static: the developer words are gone from the owner-facing social screens
  const hubSrc = fs.readFileSync(path.join(ROOT, 'app/socialhub.js'), 'utf8').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
  ok(!/docs\/SOCIAL-HUB\.md|OBS|stream key/.test(hubSrc), 'Social media screen text has no docs file name, OBS or stream key');

  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  let answer = true, asked = [];
  page.on('dialog', d => { asked.push(d.message()); return answer ? d.accept() : d.dismiss(); });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.social && SSApp.tillMissedCounts && SSApp.state().shifts, null, { timeout: 20000 });
  const txt = () => page.locator('main').innerText();
  const as = async (tier, hash) => { await page.evaluate(([t, hs]) => { const S = SSApp.state(); S.tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, [tier, hash]); await page.waitForTimeout(700); };
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });

  // ---------- 1. Social posts ----------
  await page.evaluate(() => { const x = SSApp.state().social; x.posts.push({ id: 'w2-nophoto', site: SSApp.state().site, by: 'Owner', at: new Date().toISOString(), kind: 'arrival', item: 'No photo book', caption: 'Just in: a new book. On the front table now.', photo: null, nets: ['facebook'], status: 'approved', okBy: 'Owner' }); SSApp.save(true); });
  await as('owner', '#/social');
  await page.click('main [role=tab]:has-text("Ready to go out")'); await page.waitForTimeout(400);
  const cardOf = item => page.locator('main .card', { has: page.locator('b', { hasText: item }) }).last();
  const withPhoto = cardOf('Spy x Family'), noPhoto = cardOf('No photo book');
  ok(await withPhoto.locator('button:has-text("Save the photo")').count() === 1, 'a post with a photo has Save the photo');
  ok(await noPhoto.locator('button:has-text("Save the photo")').count() === 0, 'a post with no photo has no Save the photo');
  ok(await noPhoto.locator('a:has-text("Edit")').getAttribute('href') === '#/post/edit=w2-nophoto', 'a ready post has Edit, opening the post form');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'w2-ready-post.png'), fullPage: true });
  answer = false; asked = [];
  await noPhoto.locator('button:has-text("Delete")').click(); await page.waitForTimeout(400);
  ok(asked.length === 1 && /Delete this post/.test(asked[0]), 'Delete asks first');
  ok(await page.evaluate(() => SSApp.state().social.posts.some(p => p.id === 'w2-nophoto')), 'saying no keeps the post');
  answer = true;
  await cardOf('No photo book').locator('button:has-text("Delete")').click(); await page.waitForTimeout(500);
  ok(!(await page.evaluate(() => SSApp.state().social.posts.some(p => p.id === 'w2-nophoto'))), 'saying yes deletes it');
  await page.click('main [role=tab]:has-text("Ready to go out")').catch(() => {}); await page.waitForTimeout(300);
  await withPhoto.locator('a:has-text("Edit")').click(); await page.waitForTimeout(600);
  ok(/Fix the post/.test(await txt()) && /Spy x Family/.test(await page.locator('main textarea[name=caption]').inputValue()), 'Edit opens the post with its words');
  await as('owner', '#/socialhub');
  ok(!/docs\/|OBS|stream key/.test(await txt()), 'Social media screen shows no developer words');

  // ---------- 2. Switched-off module ----------
  await page.evaluate(() => { const S = SSApp.state(); S.mods[S.site] = S.mods[S.site] || {}; delete S.mods[S.site].rewards; SSApp.save(true); });
  await as('manager', '#/rewards');
  let t = await txt();
  ok(/switched off for this store/.test(t) && /What it does/.test(t) && /Ask the owner to turn this on/.test(t) && !(await page.locator('main button', { hasText: /^Turn on / }).count()), 'a manager sees what it does and "Ask the owner to turn this on", no button');
  await as('owner', '#/rewards');
  t = await txt();
  ok(/What it does/.test(t) && !(await page.locator('main a[href="#/modules"]').count()), 'the owner sees what it does, not a trip to Modules');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'w2-module-off.png'), fullPage: true });
  await page.click('main button:has-text("Turn on Store rewards")'); await page.waitForTimeout(800);
  ok(await page.evaluate(() => { const S = SSApp.state(); return S.mods[S.site].rewards.on === true; }) && !/switched off/.test(await txt()), 'Turn on switches it on and opens the screen');
  await page.evaluate(() => { const S = SSApp.state(); delete S.mods[S.site].rewards; SSApp.save(true); });

  // ---------- 3. Worked day, no drawer count ----------
  const missing = () => page.locator('main .needs a[href="#/drawerlog"]');
  await as('manager', '#/home');
  ok(!(await page.evaluate(() => SSApp.tillMissedCounts().length)), 'the sample store (sample punches) is quiet');
  const day = await page.evaluate(() => {
    const A = SSApp, S = A.state(), d = A.addDays(A.isoDay(new Date()), -2), team = S.shifts.team[S.site];
    const alex = team.find(p => p.tier === 'staff'), own = team.find(p => p.tier === 'owner');
    const pu = S.shifts.punches[S.site];
    // the owner alone on day -3: optional count, so no flag
    const d3 = A.addDays(d, -1);
    pu.push({ id: 'w2-own', pid: own.id, who: own.n, in: new Date(d3 + 'T09:00:00').toISOString(), out: new Date(d3 + 'T15:00:00').toISOString(), brk: 0, via: 'tablet' });
    // drop any sample-count sessions on those days so the test is about these punches only
    const st = S.till.sites[S.site]; st.sessions = st.sessions.filter(x => ![d, d3].includes(A.isoDay(new Date(x.inAt))) && ![d, d3].includes(A.isoDay(new Date(x.closeAt || x.inAt))));
    A.save(true);
    const quiet = A.tillMissedCounts().length === 0;
    pu.push({ id: 'w2-alex', pid: alex.id, who: alex.n, in: new Date(d + 'T10:00:00').toISOString(), out: new Date(d + 'T15:00:00').toISOString(), brk: 0, via: 'tablet' });
    A.save(true);
    return { d, quiet, who: alex.n };
  });
  ok(day.quiet, 'a day only the owner worked is not flagged');
  await as('manager', '#/home');
  const line = (await missing().count()) ? await missing().innerText() : '';
  ok(/Drawer: .*worked, no count/.test(line) && line.includes(day.who), 'Today (manager) shows "' + line.split('\n')[0] + '" linking to Drawer counts');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'w2-missed-count.png'), fullPage: true });
  await as('owner', '#/home');
  if (await page.locator('main button:has-text("Hide the quick start")').count()){ await page.click('main button:has-text("Hide the quick start")'); await as('owner', '#/home'); } // a brand-new store shows only Connect Shopify
  ok(await missing().count() === 1, 'the owner sees it too');
  await as('staff', '#/home');
  ok(!(await page.locator('main a[href="#/drawerlog"]').count()), 'staff don\'t see it');
  await page.evaluate(d => { const A = SSApp, S = A.state(), st = S.till.sites[S.site];
    st.sessions.push({ id: 'w2-sess', site: S.site, who: 'Alex (sample)', inAt: new Date(d + 'T10:00:00').toISOString(), inTotal: 150, events: [], sales: 50, refunds: 0, outTotal: 200, expected: 200, diff: 0, closeAt: new Date(d + 'T15:00:00').toISOString(), closedBy: 'Alex (sample)', left: 150, toSafe: 50 }); A.save(true); }, day.d);
  await as('manager', '#/home');
  ok(!(await missing().count()), 'once the day has a count, the line goes away');

  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
