// Run: node tests/bookmix-test.js [screenshot folder]
// Your book mix (#/bookmix):
//   A. the counting without a browser: shares by category, book age and viewpoint; blanks counted apart; a series tag
//      covers every volume; Shopify's product type and BISAC fill the category; what a pick does to the aim
//   B. in the demo app: a manager sets an aim, the screen shows ordered vs aim vs shelf, a book is tagged as you go,
//      the reorder chip says toward / away, staff can't open it, no page errors
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = { window: {}, console }; ctx.window.window = ctx.window; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', 'bookmix.js'), 'utf8'), ctx);
const X = ctx.window.SSMix;
ok(!!(X && X.mix && X.effect), 'bookmix.js loads without the app (pure part)');

const T = { cat:[{l:'Manga', p:30}, {l:'Fiction', p:40}], age:[{l:'Classic (26 years or more)', p:30}], view:[{l:'Classical virtue ethics', p:50}] };
const tags = [{name:'Chainsaw Man', series:true, views:['Nihilism']}, {name:'Pride and Prejudice', views:['Classical virtue ethics']}];
const items = [{title:'Chainsaw Man, Vol. 1', qty:6, ptype:'Manga', pub:'2020-10-06'}, {title:'Pride and Prejudice', qty:2, subjects:'FIC004000', year:1813}, {title:'Mystery thing', qty:2}];
const m = X.mix(items, tags, T, 2026);
const row = (ax, l) => m.axes[ax].find(r => r.l === l);
ok(m.total === 10 && m.known.cat === 8 && m.unknown.cat === 2, 'untagged copies are counted apart (2 of 10 have no category) and left out of the shares');
ok(row('cat', 'Manga').share === 75 && row('cat', 'Manga').gap === 45 && row('cat', 'Fiction').gap === -15, 'Manga 75% vs aim 30% (45 over), Fiction 25% vs 40% (15 under)');
ok(row('age', 'Classic (26 years or more)').qty === 2 && row('age', 'Backlist (6 to 25 years)').qty === 6, 'book age from the year: 1813 is a classic, 2020 is backlist (in 2026)');
ok(row('view', 'Nihilism').target === null && row('view', 'Classical virtue ethics').target === 50, 'a viewpoint outside the aim has no target: it is counted, never marked as wrong');
ok(X.ageOf(2026, 2026) === 'New (this year or last)' && X.ageOf(2025, 2026) === 'New (this year or last)' && X.ageOf(2021, 2026) === 'Recent (2 to 5 years)' && X.ageOf(null, 2026) === null, 'age bands: this year or last is new, 5 years is recent, no year is unknown');
const p2 = X.profile({title:'Chainsaw Man, Vol. 2'}, tags, X.DEF_CATS, 2026);
ok(p2.views[0] === 'Nihilism' && p2.tag.name === 'Chainsaw Man', 'a series tag covers volume 2 too');
ok(p2.cat === 'Manga' && p2.catSrc === 'guess', 'a volume with no product type is guessed as Manga, and marked as a guess');
ok(X.autoCat({subjects:'JUV039000'}, X.DEF_CATS).v === 'Kids' && X.autoCat({ptype:'YA Fiction'}, X.DEF_CATS).v === 'Teen' && X.autoCat({subjects:'REL012000'}, X.DEF_CATS).v === 'Faith and religion' && X.autoCat({ptype:'mug'}, X.DEF_CATS).v === 'Gifts and other', 'BISAC and Shopify product types fill the category');
ok(X.autoCat({cat:'Local'}, ['Local', 'Fiction']).v === 'Local', 'the store\'s own category name wins as is');
ok(X.autoCat({subjects:'GAM010000'}, X.DEF_CATS).v === 'Tabletop games and RPGs' && X.autoCat({ptype:'Dice'}, X.DEF_CATS).v === 'Tabletop games and RPGs' && X.autoCat({ptype:'Card game'}, X.DEF_CATS).v === 'Tabletop games and RPGs' && X.autoCat({ptype:'Warhammer 40,000'}, X.DEF_CATS).v === 'Miniatures and hobby paints' && X.autoCat({ptype:'Citadel paint'}, X.DEF_CATS).v === 'Miniatures and hobby paints' && X.autoCat({ptype:'Greeting card'}, X.DEF_CATS).v === 'Gifts and other', 'D&D and other RPGs, dice and card games land in Tabletop; Warhammer and Citadel paints in Miniatures; a greeting card is still a gift');
const e1 = X.effect(m, p2, 2, T);
ok(e1.dir === 'away' && e1.away.length === 1 && e1.away[0].l === 'Manga', 'two more Chainsaw Man move Manga further from its aim; the viewpoint outside a not-full aim is not "away"');
const emma = X.profile({title:'Emma', subjects:'FIC000000', year:1815}, [{name:'Emma', views:['Classical virtue ethics']}], X.DEF_CATS, 2026);
const e2 = X.effect(m, emma, 1, T);
ok(e2.toward.some(x => x.l === 'Fiction') && e2.toward.some(x => x.l === 'Classical virtue ethics'), 'a classic novel moves Fiction and its viewpoint toward the aim');
const full = { view:[{l:'Classical virtue ethics', p:100}] };
ok(X.effect(X.mix(items, tags, full, 2026), p2, 1, full).dir === 'away', 'once an aim gives out all 100%, a label outside it counts as away');
ok(X.effect(m, X.profile({title:'Blank'}, [], [], 2026), 1, T).dir === 'none', 'a book with nothing known has no effect to show');
const ct = X.cleanTargets({cat:[{l:' Manga ', p:140}, {l:'manga', p:5}, {l:'', p:3}], view:'x'});
ok(ct.cat.length === 1 && ct.cat[0].p === 100 && ct.cat[0].l === 'Manga' && ct.view.length === 0, 'aims are cleaned: percent kept 0-100, no duplicates, no blanks');
const sheet = X.readTagSheet([['Series','Category','Year','Viewpoints'], ['Dr. Stone','Manga','2018','Techno-Puritan; Pragmatism'], ['','x','','']]);
ok(sheet.length === 1 && sheet[0].series && sheet[0].views.length === 2 && sheet[0].year === 2018, 'a tag sheet (for example from the manga guide) is read, viewpoints split by ;');

// ---------- B: in the demo app ----------
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const mk = async vp => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
    await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p); if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: 'nf' });
      rt.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' }); });
    const page = await c.newPage(); page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) page.errs.push(m.text()); });
    page.on('dialog', d => d.accept());
    await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    await page.evaluate(() => { const A = SSApp, S = A.state(); S.tier = 'manager'; const d = A.addDays(A.isoDay(new Date()), -10);
      SSAllIn.addNotices([{kind:'order', ven:'PRH', order:'MIX-1', date:d, lines:[{code:'9781974709939', t:'Chainsaw Man, Vol. 1', qty:6}, {code:'9780000000101', t:'Sample Novel', qty:2}, {code:'t:mystery', t:'Mystery thing', qty:2}]}], 'test');
      A.save(true); location.hash = '#/bookmix'; });
    await page.waitForTimeout(500); return page;
  };
  const page = await mk({ width: 390, height: 844 });
  const txt = () => page.innerText('main');
  let t = await txt();
  ok(/Your book mix/.test(t) && /10 copies ordered/.test(t), 'a manager opens Your book mix; the 10 copies from the order log are counted');
  ok(/No aim set yet/.test(t) && /Set your aim/.test(t), 'with no aim the numbers still show, and "Set your aim" is open');
  ok(/50% margin rule/.test(t) && /Nothing is ordered here/.test(t), 'the screen says the aim never changes margins or quantities');
  // set an aim: Manga 30, Fiction 40; a viewpoint label
  const addAim = async (axis, l, pc) => { const f = page.locator('form:has(input[aria-label="New ' + axis + ' label"])');
    await f.locator('input[type=text]').fill(l); await f.locator('input[type=number]').fill(pc); await f.locator('button:has-text("Add")').click(); await page.waitForTimeout(250); };
  await addAim('category', 'Manga', '30'); await addAim('category', 'Fiction', '40'); await addAim('viewpoint', 'Christian', '20');
  const aim = await page.evaluate(() => SSApp.state().bookmix.sites[SSApp.state().site].targets);
  ok(aim.cat.length === 2 && aim.cat[0].l === 'Manga' && aim.cat[0].p === 30 && aim.view[0].l === 'Christian', 'the aim is saved as typed fields (label + percent) in the synced book mix area');
  t = await txt();
  ok(/Adds up to 70%\. 30% is left/.test(t), 'the aim editor says how much is left for anything else');
  ok(/Manga\s+30%\s+75% · 45 points over/.test(t) && /Fiction\s+40%\s+25% · 15 points under/.test(t), 'Category table: Manga aim 30%, ordered 75% (6 of the 8 with a category), 45 over; Fiction 15 under (its category comes from the inventory list)');
  ok(/On the shelf/.test(t), 'the shelf column shows next to what was ordered');
  ok(/Tag as you go/.test(t) && /Chainsaw Man/.test(t), 'the most-ordered untagged series is first in "Tag as you go"');
  // tag Chainsaw Man as a series with the Christian label (just to test the chips; labels are the store's own)
  const tg = page.locator('.mixtag', { hasText: 'Chainsaw Man' }).first();
  await tg.locator('input[type=number]').fill('2018');
  await tg.locator('button.chip:has-text("Christian")').click();
  await tg.locator('button:has-text("Save")').click(); await page.waitForTimeout(300);
  const tag = await page.evaluate(() => SSApp.state().bookmix.tags.find(x => x.name === 'Chainsaw Man'));
  ok(tag && tag.series && tag.year === 2018 && tag.views[0] === 'Christian' && tag.cat === 'Manga', 'tagging saves a series tag: category, year, viewpoint');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'bookmix-1-phone.png'), fullPage: true });
  // the chip on What will sell
  await page.evaluate(() => { location.hash = '#/trends'; }); await page.waitForTimeout(400);
  const chips = await page.$$eval('main a.chip', as => as.map(a => a.textContent).filter(t => /🎯/.test(t)));
  ok(chips.some(c => /Away from your mix: Manga|Mixed/.test(c)) || chips.some(c => /Tag for your mix/.test(c)), 'What will sell rows carry the 🎯 mix chip (' + chips.slice(0, 3).join(' | ') + ')');
  const cm = page.locator('.item.trend', { hasText: 'Chainsaw Man' }).first();
  ok(/Mixed: helps Christian, adds to Manga|Away from your mix: Manga/.test(await cm.innerText()), 'Chainsaw Man: adds to Manga (over aim) and helps the Christian aim it was tagged with');
  // the tag link opens the tag form
  await page.evaluate(() => { location.hash = '#/bookmix/tag/' + encodeURIComponent('Witch Hat Atelier, Vol. 3'); }); await page.waitForTimeout(400);
  ok(/Tag this book/.test(await txt()) && /Witch Hat Atelier/.test(await txt()), 'the chip\'s link opens a tag form for that book');
  await page.evaluate(() => { SSApp.state().tier = 'staff'; SSApp.save(true); location.hash = '#/home'; location.hash = '#/bookmix'; }); await page.waitForTimeout(300);
  ok(!/Tag as you go/.test(await txt()), 'front desk staff don\'t see the book mix');
  ok(page.errs.length === 0, 'No page errors' + (page.errs.length ? ': ' + page.errs.join(' | ') : ''));
  if (OUT){ const d = await mk({ width: 1280, height: 900 }); await d.evaluate(() => { const S = SSApp.state(); S.bookmix = {sites:{[S.site]:{targets:{cat:[{l:'Manga', p:30}, {l:'Fiction', p:40}, {l:'Kids', p:20}], age:[], view:[{l:'Christian', p:20}]}, views:['Christian','Classical virtue ethics'], days:90}}, tags:[{id:'t1', site:S.site, name:'Chainsaw Man', series:true, cat:'Manga', year:2018, views:['Classical virtue ethics']}]}; SSApp.save(true); SSApp.route(); }); await d.waitForTimeout(600); await d.screenshot({ path: path.join(OUT, 'bookmix-2-desktop.png'), fullPage: true }); }
  await b.close(); done();
})().catch(e => { console.error(e); fails++; done(); });
function done(){ console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
