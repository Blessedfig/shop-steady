// Run: node tests/socialhub-test.js [screenshot folder]
// Social hub (app/socialhub.js): every social account in one spot, for the person the owner picks.
//   A. rules without a browser: who may see/answer/post, addresses from handles, this week's count, open comments,
//      best post, ideas from the calendar and quests, reply starting lines
//   B. in the demo app (needs Playwright): the owner sees the hub with sample numbers and answers a comment; adds a
//      Front desk person; that person gets one "Social media" button (nobody else does) and their post skips the OK;
//      managers can be kept out; no page errors
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const H = require(path.join(ROOT, 'app', 'socialhub.js'));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// A. rules
const hub = H.hubOf({});
ok(hub.on && hub.goal === 4 && hub.mgrs === 'reply' && hub.team.length === 0, 'defaults: on, 4 a week, managers may answer, nobody named');
ok(H.access(hub, 'owner', []).controls && H.access(hub, 'manager', []).reply && !H.access(hub, 'manager', []).controls, 'owner has the controls; managers see and answer');
ok(!H.access(hub, 'staff', ['Sam']).see && /owner picks/.test(H.access(hub, 'staff', ['Sam']).why), 'Front desk not named: no hub, and it says why');
hub.team.push({who:'Sam Lee', email:'sam@x.com', reply:false, post:true});
ok(H.access(hub, 'staff', ['sam lee']).see && !H.access(hub, 'staff', ['Sam Lee']).reply && H.access(hub, 'staff', ['Sam Lee']).post, 'named person sees it; answer and post follow their ticks');
ok(H.access(hub, 'staff', [null, 'Tablet', 'SAM@x.com']).see, 'matched by sign-in email too');
hub.mgrs = 'see'; ok(H.access(hub, 'manager', []).see && !H.access(hub, 'manager', []).reply, 'managers: see only');
hub.mgrs = 'none'; ok(!H.access(hub, 'manager', ['Kim']).see, 'managers kept out unless named');
hub.on = false; ok(!H.access(hub, 'staff', ['Sam Lee']).see && H.access(hub, 'owner', []).see, 'hub off: only the owner');
ok(H.profileUrl('twitch', 'blessedfig') === 'https://www.twitch.tv/blessedfig' && H.VIDEO.every(([k, , u]) => H.NETS[k] && /^https:\/\//.test(u)), 'Twitch and the video/live pages');
ok(H.profileUrl('instagram', '@blessedfig') === 'https://www.instagram.com/blessedfig/' && H.profileUrl('tiktok', 'fig') === 'https://www.tiktok.com/@fig', 'handles become addresses');
ok(H.profileUrl('facebook', 'facebook.com/blessedfig') === 'https://facebook.com/blessedfig' && H.profileUrl('google', 'http://g.page/fig') === 'https://g.page/fig', 'addresses kept (and made https)');
ok(H.profileUrl('google', '@fig') === '' && H.profileUrl('instagram', 'bad name!') === '' && H.profileUrl('facebook', 'javascript:alert(1)') === '', 'junk refused');
const now = new Date(2026, 11, 17, 12).getTime(); // a Thursday
ok(H.weekStart(now) === '2026-12-14', 'week starts Monday');
const feed = {nets:{
  facebook:{ok:true, posts:[{id:'f1', at:'2026-12-16T15:00:00Z', likes:50, comments:5, shares:2}, {id:'f2', at:'2026-12-15T15:00:00Z', likes:10, comments:0, shares:0}, {id:'f3', at:'2026-12-08T15:00:00Z', likes:400, comments:1, shares:0}],
    comments:[{id:'c1', at:'2026-12-16T16:00:00Z', who:'Pat'}, {id:'c2', at:'2026-12-16T18:00:00Z', who:'Jo'}]},
  instagram:{ok:true, posts:[{id:'i1', at:'2026-12-16T15:05:00Z', likes:30, comments:1}], comments:[{id:'c3', at:'2026-12-16T17:00:00Z', who:'@kim'}]},
  pinterest:{ok:false, error:'expired'}}};
ok(H.weekCount([], feed, now) === 2, 'this week = busiest network (a post on Facebook and Instagram counts once)');
ok(H.weekCount([{status:'posted', postedAt:'2026-12-14T10:00:00Z'}, {status:'posted', postedAt:'2026-12-15T10:00:00Z'}, {status:'posted', postedAt:'2026-12-16T10:00:00Z'}, {status:'approved', at:'2026-12-16T10:00:00Z'}], null, now) === 3, 'no live numbers: the app\'s own posted list');
ok(H.openComments(feed, ['c2']).map(c => c.id + c.net).join() === 'c3instagram,c1facebook', 'comments from both networks, newest first, answered ones gone');
ok(H.best(feed, now).id === 'f3', 'best of the last 30 days');
ok(H.best({nets:{facebook:{ok:true, posts:[{id:'x', at:'2026-10-01T00:00:00Z', likes:9}]}}}, now) === null, 'nothing recent: no best');
const ideas = H.ideas([{id:'e1', t:'Story time', date:'2026-12-17'}, {id:'e2', t:'Manga night', date:'2026-12-20'}], [{calId:'e2', status:'approved'}], [{id:'q1', t:'Staff pick post', reward:'15 points'}], '2026-12-17');
ok(ideas.length === 2 && ideas[0].href === '#/post/cal=e1' && /today/.test(ideas[0].why) && ideas[1].href === '#/post/q=q1', 'ideas: events with no post yet, then social quests');
ok(H.replyStart('thanks', '@kim.reads') === 'Thank you, Kim! That means a lot to us.' && H.firstName('') === 'there', 'reply starts use the first name');

// B. in the browser
(async () => {
  let pw; try { pw = require('playwright'); } catch (e) { console.log('SKIP browser part (no Playwright)'); return done(); }
  const b = await pw.chromium.launch();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm' };
  for (const [vp, tag] of [[{ width: 800, height: 1280 }, 'tablet'], [{ width: 1280, height: 900 }, 'desktop']]) {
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
    const go = async (tier, hash, name) => { await page.evaluate(o => { const A = SSApp; A.myName = o.name || ''; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash, name }); await page.waitForTimeout(400); };
    const txt = () => page.locator('main').innerText();

    await go('owner', '#/socialhub');
    let t = await txt();
    ok(/This week/.test(t) && /Comments to answer \(3\)/.test(t) && /Your accounts/.test(t) && /Ready to go out/.test(t) && /Ideas to post/.test(t) && /Video and going live/.test(t) && /Best this month/.test(t), tag + ': owner sees every part with sample numbers');
    ok(/4\.2K/.test(t) && /Owner controls/.test(t), tag + ': followers and the owner controls');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'socialhub-' + tag + '-owner.png'), fullPage: true });
    // answer a comment with a starting line
    const first = page.locator('#answer .item').first();
    await first.getByRole('button', { name: 'Thank you' }).click();
    ok(/^Thank you, Pat!/.test(await first.locator('textarea').inputValue()), tag + ': starting line uses their first name');
    await first.getByRole('button', { name: 'Reply', exact: true }).click(); await page.waitForTimeout(300);
    ok(/Comments to answer \(2\)/.test(await txt()), tag + ': answered comment leaves the list');
    // owner adds a Front desk person who may post without the OK
    await page.locator('#controls summary').click();
    await page.getByLabel('Person').fill('Sam'); await page.locator('#controls').getByRole('button', { name: 'Add' }).click(); await page.waitForTimeout(300);
    // a redraw keeps an open section open on the batch branch (shell.js reopen): open it only if it closed
    if (!(await page.locator('#controls').evaluate(d => d.open))) await page.locator('#controls summary').click();
    await page.locator('#controls').getByText('Their posts skip the OK').click();
    const team = await page.evaluate(() => SSApp.state().social.settings[SSApp.state().site].hub.team);
    ok(team.length === 1 && team[0].who === 'Sam' && !team[0].reply && team[0].post, tag + ': owner added Sam (answering starts off; posts skip the OK)');
    await page.getByLabel('Instagram').fill('@samplebookshop'); await page.getByLabel('Instagram').dispatchEvent('change');
    // the Front desk home: Sam gets the button, someone else doesn't
    await go('staff', '#/home', 'Sam');
    ok(await page.locator('a.tile.big', { hasText: 'Social media' }).count() === 1, tag + ': Sam has a Social media button');
    if (OUT && tag === 'tablet') await page.screenshot({ path: path.join(OUT, 'socialhub-tablet-sam-home.png') });
    await go('staff', '#/home', 'Alex');
    ok(await page.locator('a.tile.big', { hasText: 'Social media' }).count() === 0, tag + ': Alex (not named) has no button');
    await go('staff', '#/socialhub', 'Alex');
    ok(/owner picks who runs/.test(await txt()), tag + ': Alex opening the link is told why');
    // a store whose settings were first made by this screen still asks about faces and private things under a post
    await page.evaluate(() => { window.keep = JSON.stringify(SSApp.state().social.settings); SSApp.state().social.settings = {}; });
    await go('staff', '#/socialhub', 'Sam'); await go('staff', '#/post', 'Sam');
    ok(await page.locator('main input[name^=chk_]').count() === 4, tag + ': the photo checks show under a post even when this screen made the settings');
    await page.evaluate(() => { SSApp.state().social.settings = JSON.parse(window.keep); });
    // Sam's post skips the OK and lands in Ready to go out
    await go('staff', '#/post', 'Sam');
    await page.locator('main textarea[name=caption]').fill('Story time this Saturday at 10!');
    for (const c of await page.locator('main input[name^=chk_]').all()) await c.check();
    await page.locator('main button[type=submit]').click(); await page.waitForTimeout(300);
    ok(await page.evaluate(() => !SSApp.state().social.posts.some(p => /Story time this Saturday/.test(p.caption))) && /Instagram needs a photo/.test(await page.locator('.toast').last().innerText()), tag + ': no photo + Instagram is stopped with the reason');
    await page.locator('main input[name=net_instagram]').uncheck();
    page.once('dialog', d => d.accept());
    await page.locator('main button[type=submit]').click(); await page.waitForTimeout(500);
    const mine = await page.evaluate(() => SSApp.state().social.posts.filter(p => /Story time this Saturday/.test(p.caption)).map(p => p.status));
    ok(mine.join() === 'approved' && /socialhub/.test(await page.evaluate(() => location.hash)), tag + ': Sam\'s post is ready to go out, back on the hub');
    ok(/Story time this Saturday/.test(await page.locator('#ready').innerText()), tag + ': it shows under Ready to go out');
    // managers kept out
    await page.evaluate(() => { SSApp.state().social.settings[SSApp.state().site].hub.mgrs = 'none'; SSApp.save(true); });
    await go('manager', '#/socialhub', 'Kim');
    ok(/keeps the social hub/.test(await txt()), tag + ': managers can be kept out');
    ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close(); done();
})();
function done(){ console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); }
